package com.riderdeck.macropad

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

class UsbDiagnosticInstrumentation : Instrumentation() {
    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        start()
    }

    override fun onStart() {
        val tag = "MP_USB_TEST"
        val result = Bundle()
        var success = false
        var bridge: UsbHidBridge? = null
        try {
            bridge = UsbHidBridge(targetContext)
            val devices = JSONArray(bridge.devices())
            Log.i(tag, "deviceCount=" + devices.length())
            for (i in 0 until devices.length()) {
                val d = devices.getJSONObject(i)
                val vid = d.optInt("vendorId")
                val pid = d.optInt("productId")
                if (vid != 13998 || pid != 9327) continue
                Log.i(tag, "found=36ae:246f permitted=" + d.optBoolean("hasPermission"))
                val deviceId = d.getInt("id")
                Log.i(tag, "health=" + bridge.health(deviceId).take(1200))
                val report = JSONObject(bridge.diagnose(deviceId, "0605", 400))
                Log.i(tag, "control=" + report.optString("control")
                    + " setConfig=" + report.optString("setConfig")
                    + " error=" + report.optString("error"))
                val attempts = report.optJSONArray("attempts")
                if (attempts != null) {
                    for (j in 0 until attempts.length()) {
                        val attempt = attempts.getJSONObject(j)
                        Log.i(tag, "iface=" + attempt.optInt("iface")
                            + " claim=" + attempt.optString("claim")
                            + " ctrlAfter=" + attempt.optString("controlTrasTomar")
                            + " descriptor=" + attempt.optString("reportDescriptor").take(120))
                        val tries = attempt.optJSONArray("tries")
                        if (tries != null) {
                            for (k in 0 until tries.length()) {
                                val item = tries.getJSONObject(k)
                                Log.i(tag, "try=" + item.optString("name")
                                    + " result=" + item.optString("reply").take(150))
                            }
                        }
                    }
                }
                val deep = JSONObject(bridge.deepTest(deviceId, "0605", 300))
                Log.i(tag, "deepError=" + deep.optString("error"))
                val deepInterfaces = deep.optJSONArray("interfaces")
                if (deepInterfaces != null) {
                    for (j in 0 until deepInterfaces.length()) {
                        val entry = deepInterfaces.getJSONObject(j)
                        Log.i(tag, "deepIface=" + entry.optInt("iface")
                            + " readBulk=" + entry.optString("escuchaBulk").take(110)
                            + " readQueued=" + entry.optString("escuchaRequest").take(110)
                            + " sent=" + entry.optString("escrito"))
                    }
                }
                success = true
            }
        } catch (t: Throwable) {
            Log.e(tag, "testException", t)
            result.putString("error", t.javaClass.simpleName + ": " + t.message)
        } finally {
            try { bridge?.unregister() } catch (_: Throwable) {}
        }
        result.putString("state", if (success) "completed" else "failed")
        finish(if (success) Activity.RESULT_OK else Activity.RESULT_CANCELED, result)
    }
}
