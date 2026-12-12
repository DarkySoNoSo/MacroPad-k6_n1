package com.riderdeck.macropad

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.util.Log
import org.json.JSONArray
import java.io.File
import java.security.MessageDigest

/**
 * Reads all macro bytes and saves a local backup. With noopWrite=true, rewrites
 * only the existing first 59 bytes and checks the entire 4096-byte readback.
 */
class UsbMacroRoundTripInstrumentation : Instrumentation() {
    private var allowNoopWrite = false
    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        allowNoopWrite = arguments?.getString("noopWrite") == "true"
        start()
    }

    private fun toHex(data: ByteArray) = data.joinToString("") { "%02x".format(it.toInt() and 255) }
    private fun hexBytes(value: String): ByteArray {
        check(value.length == 128 && value.startsWith("aa")) {
            "Unexpected macro report: " + value.take(24)
        }
        return ByteArray(64) { index -> value.substring(index * 2, index * 2 + 2).toInt(16).toByte() }
    }
    private fun readMacros(bridge: UsbHidBridge): ByteArray {
        val all = ByteArray(4096)
        for (offset in all.indices step 56) {
            val n = minOf(56, all.size - offset)
            val payload = byteArrayOf(6, 12, n.toByte(), offset.toByte(), (offset shr 8).toByte())
            val reply = hexBytes(bridge.transfer(toHex(payload), 1500))
            reply.copyInto(all, offset, 8, 8 + n)
        }
        return all
    }
    private fun sha256(data: ByteArray): String = MessageDigest.getInstance("SHA-256")
        .digest(data).joinToString("") { "%02x".format(it.toInt() and 255) }

    override fun onStart() {
        val bridge = UsbHidBridge(targetContext)
        val result = Bundle()
        var state = "failed"
        val tag = "MP_MACRO_AUDIT"
        try {
            val devices = JSONArray(bridge.devices())
            val device = (0 until devices.length()).map { devices.getJSONObject(it) }
                .firstOrNull { it.optInt("vendorId") == 0x36ae &&
                    it.optInt("productId") == 0x246f } ?: error("device absent")
            check(device.optBoolean("hasPermission")) { "USB permission missing" }
            check(bridge.open(device.getInt("id"), 2, UsbHidBridge.S_BULK_BULK).isEmpty())
            val before = readMacros(bridge)
            val digest = sha256(before)
            Log.i(tag, "read_ok size=" + before.size + " sha256=" + digest)
            val backup = File(targetContext.filesDir, "36ae_246f_macros_original.bin")
            if (!allowNoopWrite) {
                backup.writeBytes(before)
                check(backup.readBytes().contentEquals(before))
                state = "macro_backup_ok"
            } else {
                check(backup.exists() && backup.readBytes().contentEquals(before)) {
                    "Backup missing or device data changed. Aborting write."
                }
                val original = before.copyOfRange(0, 59)
                val payload = byteArrayOf(6, 13, 59, 0, 0) + original
                val acknowledgement = bridge.transfer(toHex(payload), 1500)
                Log.i(tag, "write_ack=" + acknowledgement.take(24))
                val after = readMacros(bridge)
                val same = before.contentEquals(after)
                Log.i(tag, "full_macro_buffer_unchanged=" + same +
                    " afterSHA256=" + sha256(after))
                check(same) { "Macro data changed; original backup is preserved" }
                check(acknowledgement.length == 128 && acknowledgement.startsWith("aa")) {
                    "Macro write acknowledgement missing"
                }
                state = "macro_noop_write_readback_ok"
            }
        } catch (e: Throwable) {
            Log.e(tag, "failed", e)
            result.putString("error", e.javaClass.simpleName + ": " + e.message)
        } finally {
            bridge.close()
        }
        result.putString("state", state)
        finish(if (state.endsWith("_ok")) Activity.RESULT_OK else Activity.RESULT_CANCELED, result)
    }
}
