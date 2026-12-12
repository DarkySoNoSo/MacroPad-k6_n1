package com.riderdeck.macropad

import android.app.Application
import android.util.Log
import ai.ansight.Ansight

class MacroPadDebugApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        runCatching {
            Ansight.initializeAndActivateDeveloperMode(
                application = this,
                clientName = "MacroPad DE Debug"
            )
        }.onFailure { Log.e("MacroPad-Ansight", "Initialisierung fehlgeschlagen", it) }
    }
}
