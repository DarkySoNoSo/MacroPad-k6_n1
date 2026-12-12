package com.riderdeck.macropad

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.util.Log
import org.json.JSONArray
import java.io.File

/** Read light settings; optional byte-identical 11-byte write/readback. */
class UsbLightAuditInstrumentation : Instrumentation() {
    private var allowNoopWrite = false
    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        allowNoopWrite = arguments?.getString("noopWrite") == "true"
        start()
    }
    private fun hexBytes(hex: String): ByteArray {
        check(hex.length == 128) { "Invalid HID report: " + hex.take(32) }
        return ByteArray(64) { i -> hex.substring(i * 2, i * 2 + 2).toInt(16).toByte() }
    }
    private fun toHex(bytes: ByteArray) =
        bytes.joinToString("") { "%02x".format(it.toInt() and 255) }

    override fun onStart() {
        val bridge = UsbHidBridge(targetContext)
        val result = Bundle()
        var state = "failed"
        val tag = "MP_LIGHT_AUDIT"
        try {
            val devices = JSONArray(bridge.devices())
            val dev = (0 until devices.length()).map { devices.getJSONObject(it) }
                .firstOrNull { it.optInt("vendorId") == 0x36ae &&
                    it.optInt("productId") == 0x246f } ?: error("device missing")
            check(dev.optBoolean("hasPermission")) { "permission missing" }
            check(bridge.open(dev.getInt("id"), 2, UsbHidBridge.S_BULK_BULK).isEmpty())
            val before = bridge.transfer("060a", 1500)
            val b = hexBytes(before)
            check(before.startsWith("aa0a")) { "Unexpected light response" }
            val count = b[2].toInt() and 255
            Log.i(tag, "light_response=$before")
            Log.i(tag, "light_report_length=$count")
            val backup = File(targetContext.filesDir, "36ae_246f_light_original.hex")
            if (!allowNoopWrite) {
                backup.writeText(before)
                check(backup.readText() == before)
                state = "light_backup_ok"
            } else {
                check(backup.exists() && backup.readText() == before) {
                    "Original backup missing or light state changed"
                }
                check(count == 11) { "Light payload length $count not validated; no write" }
                val payload = byteArrayOf(6, 11, 11, 0, 0) + b.copyOfRange(5, 16)
                val ack = bridge.transfer(toHex(payload), 1500)
                Log.i(tag, "write_ack=" + ack.take(32))
                val after = bridge.transfer("060a", 1500)
                val identical = before == after
                Log.i(tag, "light_unchanged=$identical")
                check(identical) { "Light settings changed; backup preserved" }
                check(ack.length == 128 && ack.startsWith("aa0b")) {
                    "Unexpected write acknowledgement"
                }
                state = "light_noop_write_readback_ok"
            }
        } catch (e: Throwable) {
            Log.e(tag, "failed", e)
            result.putString("error", e.javaClass.simpleName + ": " + e.message)
        } finally {
            bridge.close()
        }
        result.putString("state", state)
        finish(if (state.endsWith("_ok")) Activity.RESULT_OK
            else Activity.RESULT_CANCELED, result)
    }
}
