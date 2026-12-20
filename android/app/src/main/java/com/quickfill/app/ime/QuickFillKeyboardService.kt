package com.quickfill.app.ime

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.inputmethodservice.InputMethodService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.quickfill.app.core.Item
import com.quickfill.app.core.Totp
import com.quickfill.app.data.ItemStore
import com.quickfill.app.ui.FlowLayout
import com.quickfill.app.ui.MainActivity
import com.quickfill.app.ui.Palette
import com.quickfill.app.ui.dp
import com.quickfill.app.ui.groupCode

/**
 * QuickFill's own keyboard. Android doesn't let apps add buttons to Gboard or
 * Samsung Keyboard, so the user switches to this one when they need a saved
 * item and back again with the switch key.
 *
 * Tapping a chip inserts the item's text with [android.view.inputmethod.InputConnection.commitText];
 * 2FA chips show the live code and the seconds left, and insert the current code.
 */
class QuickFillKeyboardService : InputMethodService() {
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var store: ItemStore
    private var chips: FlowLayout? = null
    private val totpViews = mutableListOf<Pair<Item, TextView>>()
    private val storeListener: () -> Unit = { handler.post { rebuildChips() } }

    private val ticker = object : Runnable {
        override fun run() {
            updateCodes()
            handler.postDelayed(this, 1000 - System.currentTimeMillis() % 1000)
        }
    }

    override fun onCreate() {
        super.onCreate()
        store = ItemStore.get(this)
        store.addListener(storeListener)
    }

    override fun onDestroy() {
        store.removeListener(storeListener)
        handler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }

    override fun onCreateInputView(): View {
        val c: Context = this
        val p = Palette(c)
        val root = LinearLayout(c).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(p.background)
            setPadding(dp(6), dp(6), dp(6), dp(6))
        }

        val flow = FlowLayout(c).apply { setPadding(dp(2), dp(2), dp(2), dp(2)) }
        chips = flow
        val scroll = ScrollView(c).apply {
            addView(flow, MATCH_PARENT, WRAP_CONTENT)
            isVerticalScrollBarEnabled = true
        }
        root.addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, dp(190)))

        val bar = LinearLayout(c).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(6), 0, 0)
        }
        fun key(text: String, weight: Float, desc: String, onClick: () -> Unit): TextView =
            TextView(c).apply {
                this.text = text
                contentDescription = desc
                gravity = Gravity.CENTER
                textSize = 16f
                setTextColor(p.text)
                background = p.rounded(c, p.key, 8)
                setOnClickListener { onClick() }
                bar.addView(
                    this,
                    LinearLayout.LayoutParams(0, dp(44), weight).apply { setMargins(dp(3), 0, dp(3), 0) },
                )
            }

        key("⌨", 1f, "Switch keyboard") { switchBack() }.setOnLongClickListener {
            imm().showInputMethodPicker()
            true
        }
        key("QuickFill", 1.6f, "Open QuickFill") {
            startActivity(Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        key("space", 2f, "Space") { currentInputConnection?.commitText(" ", 1) }
        repeatingKey(key("⌫", 1f, "Delete") {}) { deleteBackward() }
        key("⏎", 1f, "Enter") { sendEnter() }
        root.addView(bar, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

        rebuildChips()
        return root
    }

    override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        rebuildChips()
        handler.removeCallbacks(ticker)
        handler.post(ticker)
    }

    override fun onFinishInputView(finishingInput: Boolean) {
        handler.removeCallbacks(ticker)
        super.onFinishInputView(finishingInput)
    }

    private fun rebuildChips() {
        val flow = chips ?: return
        val c: Context = this
        val p = Palette(c)
        flow.removeAllViews()
        totpViews.clear()
        val items = store.load()
        if (items.isEmpty()) {
            flow.addView(TextView(c).apply {
                text = "No saved items yet. Tap QuickFill below to add your links, templates and 2FA codes."
                setTextColor(p.muted)
                textSize = 14f
                setPadding(dp(8), dp(16), dp(8), dp(16))
            })
            return
        }
        for (item in items) {
            val chip = LinearLayout(c).apply {
                orientation = LinearLayout.VERTICAL
                background = p.rounded(c, p.surface, 18)
                setPadding(dp(14), dp(8), dp(14), dp(8))
                isClickable = true
                setOnClickListener { insert(item) }
                contentDescription = "Insert ${item.label}"
            }
            chip.addView(TextView(c).apply {
                text = item.label
                textSize = 15f
                setTextColor(p.text)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                maxWidth = dp(220)
            })
            if (item.isTotp) {
                val sub = TextView(c).apply {
                    textSize = 12f
                    setTextColor(p.accent)
                }
                chip.addView(sub)
                totpViews.add(item to sub)
            }
            flow.addView(chip)
        }
        updateCodes()
    }

    private fun updateCodes() {
        val now = System.currentTimeMillis()
        for ((item, view) in totpViews) {
            view.text = try {
                val code = Totp.now(item.totpSecret.orEmpty(), now)
                val prefix = if (item.kind == Item.Kind.PASSWORD_TOTP) "•••• + " else ""
                "$prefix${groupCode(code.code)} · ${code.secondsLeft}s"
            } catch (_: Totp.TotpException) {
                "invalid 2FA key"
            }
        }
    }

    private fun insert(item: Item) {
        val ic = currentInputConnection ?: return
        val text = try {
            item.output()
        } catch (_: Totp.TotpException) {
            return
        }
        ic.commitText(text, 1)
    }

    private fun deleteBackward() {
        val ic = currentInputConnection ?: return
        val selected = ic.getSelectedText(0)
        if (!selected.isNullOrEmpty()) {
            ic.commitText("", 1)
        } else {
            sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL)
        }
    }

    private fun sendEnter() {
        val info = currentInputEditorInfo
        val ic = currentInputConnection ?: return
        val action = (info?.imeOptions ?: 0) and EditorInfo.IME_MASK_ACTION
        val noEnterAction = (info?.imeOptions ?: 0) and EditorInfo.IME_FLAG_NO_ENTER_ACTION != 0
        val multiLine = (info?.inputType ?: 0) and android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE != 0
        if (!multiLine && !noEnterAction && action != EditorInfo.IME_ACTION_NONE && action != EditorInfo.IME_ACTION_UNSPECIFIED) {
            ic.performEditorAction(action)
        } else {
            sendDownUpKeyEvents(KeyEvent.KEYCODE_ENTER)
        }
    }

    /** Back to the keyboard used before QuickFill; falls back to the system picker. */
    private fun switchBack() {
        val switched = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            switchToPreviousInputMethod()
        } else {
            @Suppress("DEPRECATION")
            window?.window?.attributes?.token?.let { imm().switchToLastInputMethod(it) } ?: false
        }
        if (!switched) imm().showInputMethodPicker()
    }

    private fun imm() = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager

    /** Repeats [action] while the key is held, like a normal backspace. */
    @SuppressLint("ClickableViewAccessibility")
    private fun repeatingKey(view: View, action: () -> Unit) {
        val repeat = object : Runnable {
            override fun run() {
                action()
                handler.postDelayed(this, 60)
            }
        }
        view.setOnTouchListener { v, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    v.isPressed = true
                    action()
                    handler.postDelayed(repeat, 400)
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    v.isPressed = false
                    handler.removeCallbacks(repeat)
                }
            }
            true
        }
    }
}
