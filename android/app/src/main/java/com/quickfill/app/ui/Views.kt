package com.quickfill.app.ui

import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup

/** Small helpers for the code-built layouts (no XML layouts, no AppCompat). */
fun Context.dp(v: Int): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

fun Context.isDark(): Boolean =
    (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

/** Colors shared by the keyboard and the app screens, for light and dark mode. */
class Palette(context: Context) {
    private val dark = context.isDark()
    val background = if (dark) Color.rgb(0x1b, 0x1c, 0x20) else Color.rgb(0xec, 0xee, 0xf2)
    val surface = if (dark) Color.rgb(0x2b, 0x2d, 0x33) else Color.WHITE
    val key = if (dark) Color.rgb(0x3a, 0x3d, 0x44) else Color.rgb(0xd5, 0xd9, 0xe0)
    val text = if (dark) Color.rgb(0xec, 0xee, 0xf2) else Color.rgb(0x1b, 0x1c, 0x20)
    val muted = if (dark) Color.rgb(0x9a, 0xa0, 0xab) else Color.rgb(0x5f, 0x66, 0x72)
    val accent = Color.rgb(0x0a, 0x7b, 0xbb)
    val danger = Color.rgb(0xc6, 0x28, 0x28)

    fun rounded(context: Context, color: Int, radiusDp: Int = 10): GradientDrawable =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = context.dp(radiusDp).toFloat()
        }
}

/** Lays children out left to right, wrapping to a new line when a row is full. */
class FlowLayout(context: Context) : ViewGroup(context) {
    var gap = context.dp(6)

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val maxWidth = MeasureSpec.getSize(widthMeasureSpec) - paddingLeft - paddingRight
        var x = 0
        var y = 0
        var rowHeight = 0
        for (i in 0 until childCount) {
            val child = getChildAt(i)
            if (child.visibility == View.GONE) continue
            child.measure(MeasureSpec.makeMeasureSpec(maxWidth, MeasureSpec.AT_MOST), MeasureSpec.UNSPECIFIED)
            if (x > 0 && x + child.measuredWidth > maxWidth) {
                x = 0
                y += rowHeight + gap
                rowHeight = 0
            }
            x += child.measuredWidth + gap
            rowHeight = maxOf(rowHeight, child.measuredHeight)
        }
        val height = y + rowHeight + paddingTop + paddingBottom
        setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), resolveSize(height, heightMeasureSpec))
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val maxWidth = r - l - paddingLeft - paddingRight
        var x = 0
        var y = 0
        var rowHeight = 0
        for (i in 0 until childCount) {
            val child = getChildAt(i)
            if (child.visibility == View.GONE) continue
            if (x > 0 && x + child.measuredWidth > maxWidth) {
                x = 0
                y += rowHeight + gap
                rowHeight = 0
            }
            child.layout(
                paddingLeft + x,
                paddingTop + y,
                paddingLeft + x + child.measuredWidth,
                paddingTop + y + child.measuredHeight,
            )
            x += child.measuredWidth + gap
            rowHeight = maxOf(rowHeight, child.measuredHeight)
        }
    }
}

/** "123456" -> "123 456" for easier reading. */
fun groupCode(code: String): String = if (code.length == 6) code.substring(0, 3) + " " + code.substring(3) else code
