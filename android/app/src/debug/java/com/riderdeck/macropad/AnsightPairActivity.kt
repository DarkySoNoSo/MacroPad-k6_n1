package com.riderdeck.macropad

import android.app.Activity
import android.os.Bundle
import android.util.Log
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import ai.ansight.Ansight

class AnsightPairActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(32, 32, 32, 32)
        }
        val title = TextView(this).apply {
            text = "MacroPad – Ansight-Entwicklerdiagnose"
            textSize = 20f
            gravity = Gravity.CENTER
        }
        val hint = TextView(this).apply {
            text = "Auf PC GAME den Ansight-QR-Code anzeigen und hier scannen. Nur im Debug-Build verfügbar."
            gravity = Gravity.CENTER
        }
        val button = Button(this).apply {
            text = "Ansight-QR-Code scannen"
            setOnClickListener {
                runCatching { Ansight.enrollFromQrCode(this@AnsightPairActivity) }
                    .onFailure { Log.e("MacroPad-Ansight", "QR-Scanner fehlgeschlagen", it) }
            }
        }
        val layout = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        )
        root.addView(title, layout)
        root.addView(hint, layout)
        root.addView(button, layout)
        setContentView(root)
    }
}
