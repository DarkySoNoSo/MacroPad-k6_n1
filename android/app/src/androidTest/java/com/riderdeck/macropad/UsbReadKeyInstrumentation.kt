package com.riderdeck.macropad

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.util.Log
import org.json.JSONArray

/** Device read-only audit of all nine key assignments, before any write. */
class UsbReadKeyInstrumentation : Instrumentation() {
    override fun onCreate(arguments: Bundle?) { super.onCreate(arguments); start() }
    override fun onStart() {
        val result = Bundle()
        val bridge = UsbHidBridge(targetContext)
        var state = "failed"
        try {
            val devices = JSONArray(bridge.devices())
            val device = (0 until devices.length()).map { devices.getJSONObject(it) }
                .firstOrNull { it.optInt("vendorId") == 0x36ae &&
                    it.optInt("productId") == 0x246f } ?: error("device missing")
            check(device.optBoolean("hasPermission"))
            check(bridge.open(device.getInt("id"), 2, UsbHidBridge.S_BULK_BULK).isEmpty())
            val request = "06083a0000000000"
            val response = bridge.transfer(request, 1500)
            Log.i("MP_KEY_BACKUP", "response=$response")
            check(response.startsWith("aa07") && response.length == 128) {
                "Invalid report: " + response.take(36)
            }
            val data = response.substring(16, 16 + 9 * 8)
            Log.i("MP_KEY_BACKUP", "nine_keys=$data")
            state = "read_ok"
        } catch (e: Throwable) {
            Log.e("MP_KEY_BACKUP", "failed", e)
            result.putString("error", e.javaClass.simpleName + ": " + e.message)
        } finally {
            bridge.close()
        }
        result.putString("state", state)
        finish(if (state == "read_ok") Activity.RESULT_OK else Activity.RESULT_CANCELED, result)
    }
}
