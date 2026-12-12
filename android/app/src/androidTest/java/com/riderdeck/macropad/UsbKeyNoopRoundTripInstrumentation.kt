package com.riderdeck.macropad

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.util.Log
import org.json.JSONArray

/** Idempotent write test: preserve all existing key assignments. */
class UsbKeyNoopRoundTripInstrumentation : Instrumentation() {
    override fun onCreate(arguments: Bundle?) { super.onCreate(arguments); start() }

    override fun onStart() {
        val result = Bundle()
        val bridge = UsbHidBridge(targetContext)
        var state = "failed"
        val tag = "MP_KEY_ROUNDTRIP"
        try {
            val devices = JSONArray(bridge.devices())
            val device = (0 until devices.length()).map { devices.getJSONObject(it) }
                .firstOrNull { it.optInt("vendorId") == 0x36ae &&
                    it.optInt("productId") == 0x246f } ?: error("device not connected")
            check(device.optBoolean("hasPermission")) { "USB permission missing" }
            val opened = bridge.open(device.getInt("id"), 2, UsbHidBridge.S_BULK_BULK)
            check(opened.isEmpty()) { "open failed: $opened" }

            val request = "06083a0000000000"
            val before = bridge.transfer(request, 1500)
            check(before.length == 128 && before.startsWith("aa07")) {
                "Cannot safely read before writing: " + before.take(32)
            }
            val originalNineKeys = before.substring(16, 16 + 9 * 8)
            val firstKey = before.substring(16, 24)
            Log.i(tag, "read_before_ok firstKey=$firstKey nineKeys=$originalNineKeys")

            // Set key 0 to its current value. No remapping is requested.
            val response = bridge.transfer("0610070000000000" + firstKey, 1500)
            Log.i(tag, "write_ack=" + response.take(32))
            val after = bridge.transfer(request, 1500)
            Log.i(tag, "read_after=" + after.take(32))
            check(after.startsWith("aa07") && after.length == 128) { "Readback failed" }
            val same = originalNineKeys == after.substring(16, 16 + 9 * 8)
            Log.i(tag, "all_nine_keys_unchanged=$same")
            check(same) { "Key assignments changed; check backup!" }
            check(response.startsWith("aa") && response.length == 128) {
                "No valid acknowledgement for write: " + response.take(32)
            }
            state = "no_change_write_ack_and_readback_ok"
        } catch (e: Throwable) {
            Log.e(tag, "failed", e)
            result.putString("error", e.javaClass.simpleName + ": " + e.message)
        } finally {
            bridge.close()
        }
        result.putString("state", state)
        finish(if (state == "no_change_write_ack_and_readback_ok") Activity.RESULT_OK
            else Activity.RESULT_CANCELED, result)
    }
}
