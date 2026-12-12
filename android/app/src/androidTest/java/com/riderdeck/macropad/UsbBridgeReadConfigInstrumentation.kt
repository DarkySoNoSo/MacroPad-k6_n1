package com.riderdeck.macropad

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.util.Log
import org.json.JSONArray

/** Real USB integration test: read configuration only, never write settings. */
class UsbBridgeReadConfigInstrumentation : Instrumentation() {
    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        start()
    }

    override fun onStart() {
        val tag = "MP_BRIDGE_TEST"
        val result = Bundle()
        val bridge = UsbHidBridge(targetContext)
        var state = "failed"
        try {
            val devices = JSONArray(bridge.devices())
            val device = (0 until devices.length())
                .map { devices.getJSONObject(it) }
                .firstOrNull { it.optInt("vendorId") == 0x36ae &&
                    it.optInt("productId") == 0x246f }
                ?: error("G-LRA k6_n1 not connected")
            check(device.optBoolean("hasPermission")) { "USB permission missing" }
            val deviceId = device.getInt("id")
            val opened = bridge.open(deviceId, 2, UsbHidBridge.S_BULK_BULK)
            check(opened.isEmpty()) { "open: $opened" }
            val reply = bridge.transfer("0605", 1500)
            Log.i(tag, "replyLength=" + reply.length / 2 +
                " prefix=" + reply.take(36))
            check(reply.startsWith("aa05")) { "Unexpected config response: " + reply.take(20) }
            check(reply.length == 128) { "Wrong report size: " + reply.length / 2 }
            state = "config_read_ok"
        } catch (e: Throwable) {
            Log.e(tag, "integration_failed", e)
            result.putString("error", e.javaClass.simpleName + ": " + e.message)
        } finally {
            bridge.close()
        }
        result.putString("state", state)
        finish(if (state == "config_read_ok") Activity.RESULT_OK
            else Activity.RESULT_CANCELED, result)
    }
}
